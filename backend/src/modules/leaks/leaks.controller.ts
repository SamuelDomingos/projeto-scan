import {
  Controller,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common"
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger"

import { CurrentUser } from "../../common/decorators"
import type { AuthUser } from "../../common/types/auth-user"
import { LeaksService } from "./leaks.service"

@ApiTags("leaks")
@ApiBearerAuth()
@Controller("scans")
export class LeaksController {
  constructor(private readonly leaks: LeaksService) {}

  /** Verifica vazamentos de credenciais do domínio do scan (HIBP). */
  @Post(":id/leaks")
  @HttpCode(200)
  verificar(
    @CurrentUser() user: AuthUser,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.leaks.verificar(user.id, id)
  }
}
