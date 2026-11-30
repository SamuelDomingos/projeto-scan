import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from "@nestjs/common"
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger"
import type { Request } from "express"

import { CurrentUser } from "../../common/decorators"
import type { AuthUser } from "../../common/types/auth-user"
import { AnalysisService } from "../analysis/analysis.service"
import { CreateScanDto, ListScansQuery } from "./dto/create-scan.dto"
import { RetryScanDto } from "./dto/retry-scan.dto"
import { ScansService } from "./scans.service"

@ApiTags("scans")
@ApiBearerAuth()
@Controller("scans")
export class ScansController {
  constructor(
    private readonly scans: ScansService,
    private readonly analysis: AnalysisService,
  ) {}

  @Post()
  @HttpCode(201)
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateScanDto,
    @Req() req: Request,
  ) {
    return this.scans.create(user.id, dto, req.ip ?? null)
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListScansQuery) {
    return this.scans.list(user.id, query)
  }

  /** Opções de rede de saída (labels apenas, nunca a URL do proxy). */
  @Get("egress-options")
  egressOptions() {
    return this.scans.egressOptions()
  }

  @Get(":id")
  detail(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.scans.detail(user.id, id)
  }

  /** Grafo do scan: ativos, cobertura e arestas entre achados. */
  @Get(":id/graph")
  graph(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.scans.graph(user.id, id)
  }

  @Post(":id/cancel")
  @HttpCode(200)
  cancel(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.scans.cancel(user.id, id)
  }

  /** Repetir scan: do começo ou retomando a superfície já descoberta. */
  @Post(":id/retry")
  @HttpCode(201)
  retry(
    @CurrentUser() user: AuthUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: RetryScanDto,
    @Req() req: Request,
  ) {
    return this.scans.retry(user.id, id, dto.mode, req.ip ?? null)
  }

  /** Análise assistida por IA: resumo executivo + prompt de correção. */
  @Post(":id/analysis")
  @HttpCode(200)
  analyze(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.analysis.analisar(user.id, id)
  }
}
