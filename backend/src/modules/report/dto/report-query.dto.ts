import { ApiPropertyOptional } from "@nestjs/swagger"
import { IsIn, IsOptional, IsString, MaxLength } from "class-validator"

export class ReportQueryDto {
  @ApiPropertyOptional({
    enum: ["html", "pdf"],
    default: "html",
    description: "Formato do relatório.",
  })
  @IsOptional()
  @IsIn(["html", "pdf"])
  format?: "html" | "pdf"

  @ApiPropertyOptional({
    description: "Marca exibida no cabeçalho (white-label).",
    example: "Minha Consultoria",
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  brand?: string

  @ApiPropertyOptional({
    description: "URL http(s) de um logo para o cabeçalho (HTML).",
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  logo?: string
}
