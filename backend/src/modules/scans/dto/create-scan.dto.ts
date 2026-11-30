import {
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator"
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger"

/** Mesmo formato aceito no cadastro de domínio (CreateDomainDto). */
const HOSTNAME_RE =
  /^(?!-)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i

export class CreateScanDto {
  @ApiPropertyOptional({ description: "UUID do domínio da conta" })
  @IsOptional()
  @IsUUID()
  domainId?: string

  @ApiPropertyOptional({
    description:
      "Hostname do alvo. Cria o domínio na conta se ainda não existir (autorização presumida pelo scan).",
    example: "exemplo.com",
  })
  @IsOptional()
  @IsString()
  @Matches(HOSTNAME_RE, { message: "Hostname inválido (ex.: exemplo.com)" })
  @MinLength(3)
  @MaxLength(253)
  domain?: string

  @ApiPropertyOptional({
    description: "Alvo específico (subdomínio/caminho). Vazio = hostname do domínio.",
    example: "api.exemplo.com",
  })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(253)
  target?: string

  @ApiPropertyOptional({
    enum: ["QUICK", "STANDARD", "DEEP"],
    default: "DEEP",
  })
  @IsOptional()
  @IsIn(["QUICK", "STANDARD", "DEEP"])
  profile?: "QUICK" | "STANDARD" | "DEEP"

  @ApiPropertyOptional({ example: "Auditoria de novembro" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string

  @ApiProperty({
    description:
      "Confirmação de que o usuário tem autorização escrita do dono do alvo para testar.",
  })
  @IsBoolean()
  authorizationConfirmed!: boolean

  @ApiPropertyOptional({
    enum: ["light", "standard", "aggressive"],
    default: "standard",
    description:
      "Intensidade do scan. `aggressive` exige confirmação explícita de autorização para exploração.",
  })
  @IsOptional()
  @IsIn(["light", "standard", "aggressive"])
  intensity?: "light" | "standard" | "aggressive"

  @ApiPropertyOptional({
    default: false,
    description:
      "Confirmação explícita de autorização para testes ativos (exploração).",
  })
  @IsOptional()
  @IsBoolean()
  authorizationExploit?: boolean

  @ApiPropertyOptional({
    default: false,
    description:
      "Autoriza testar lógica de negócio (checkout/preço) criando apenas pedidos inválidos de teste, sem cobrança.",
  })
  @IsOptional()
  @IsBoolean()
  authorizationBusinessLogic?: boolean

  @ApiPropertyOptional({
    enum: ["both", "active"],
    default: "both",
    description:
      "`both` cobre passivo + ativo; `active` exige intensity aggressive e autorização de exploração.",
  })
  @IsOptional()
  @IsIn(["both", "active"])
  scanType?: "both" | "active"

  @ApiPropertyOptional({
    default: "direct",
    description:
      "Rede de saída: `direct` ou uma das opções de GET /v1/scans/egress-options.",
  })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  egress?: string

  @ApiPropertyOptional({
    description:
      "Usuário de conta de teste autorizada para login automático no alvo. Opcional.",
    example: "admin",
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  loginUser?: string

  @ApiPropertyOptional({
    description: "Senha da conta de teste. Nunca é devolvida pela API.",
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  loginPass?: string

  @ApiPropertyOptional({
    description:
      "Usuário da segunda conta de teste (menor privilégio) para comparação de autorização/IDOR.",
    example: "usuario.comum",
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  loginUser2?: string

  @ApiPropertyOptional({
    description: "Senha da segunda conta. Nunca é devolvida pela API.",
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  loginPass2?: string

  @ApiPropertyOptional({
    description: "Metas do scan definidas pelo usuário (ex.: 'acesso total do sistema', 'contornar paywall').",
    example: ["acesso total do sistema", "contornar paywall", "extrair banco de dados"],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  goals?: string[]
}

export class ListScansQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(["QUEUED", "RUNNING", "COMPLETED", "FAILED", "CANCELLED"])
  status?: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED"

  @ApiPropertyOptional({ description: "Filtra os scans de um domínio." })
  @IsOptional()
  @IsUUID()
  domainId?: string

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  page?: number

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  limit?: number
}
