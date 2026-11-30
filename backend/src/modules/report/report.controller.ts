import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Res,
} from "@nestjs/common"
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger"
import type { Response } from "express"

import { CurrentUser } from "../../common/decorators"
import type { AuthUser } from "../../common/types/auth-user"
import { ReportQueryDto } from "./dto/report-query.dto"
import { ReportService } from "./report.service"

@ApiTags("report")
@ApiBearerAuth()
@Controller("scans")
export class ReportController {
  constructor(private readonly report: ReportService) {}

  /** Relatório do scan em HTML ou PDF (white-label opcional). */
  @Get(":id/report")
  async gerar(
    @CurrentUser() user: AuthUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Query() query: ReportQueryDto,
    @Res() res: Response,
  ): Promise<void> {
    const resultado = await this.report.gerar(user.id, id, query)

    if (resultado.formato === "html") {
      res
        .type("text/html; charset=utf-8")
        .send(resultado.conteudo as string)
      return
    }

    res
      .type("application/pdf")
      .setHeader(
        "Content-Disposition",
        `attachment; filename="${resultado.nomeArquivo ?? `relatorio-${id}.pdf`}"`,
      )
      .send(resultado.conteudo as Buffer)
  }
}
