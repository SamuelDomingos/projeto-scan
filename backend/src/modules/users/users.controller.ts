import { Body, Controller, Get, Patch } from "@nestjs/common"
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger"

import { CurrentUser } from "../../common/decorators"
import type { AuthUser } from "../../common/types/auth-user"
import { UpdateProfileDto } from "./dto/update-profile.dto"
import { UsersService } from "./users.service"

@ApiTags("users")
@ApiBearerAuth()
@Controller("users")
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get("me")
  async me(@CurrentUser() user: AuthUser) {
    const encontrado = await this.users.findById(user.id)
    return { user: this.users.toPublic(encontrado) }
  }

  @Patch("me")
  async update(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    const atualizado = await this.users.updateProfile(user.id, dto)
    return { user: atualizado }
  }
}
