import { IsOptional, IsString, IsUrl, MaxLength, MinLength } from "class-validator"
import { ApiPropertyOptional } from "@nestjs/swagger"

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: "Seu Nome" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string

  @ApiPropertyOptional({ example: "https://cdn.exemplo.com/avatar.png" })
  @IsOptional()
  @IsUrl({ require_tld: false })
  image?: string
}
