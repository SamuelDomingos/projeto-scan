import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common"
import type { Request, Response } from "express"

/**
 * Normaliza todas as respostas de erro no formato que o frontend espera:
 * `{ statusCode, error, message, detail }` — com `detail` sempre string.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name)

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp()
    const res = ctx.getResponse<Response>()
    const req = ctx.getRequest<Request>()

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR

    let error = "Internal Server Error"
    let message: string | string[] = "Erro interno do servidor"

    if (exception instanceof HttpException) {
      const resposta = exception.getResponse()
      if (typeof resposta === "string") {
        message = resposta
        error = exception.name
      } else {
        const obj = resposta as Record<string, unknown>
        message = (obj.message as string | string[]) ?? exception.message
        error = (obj.error as string) ?? exception.name
      }
    }

    const detail = Array.isArray(message)
      ? (message[0] ?? "Requisição inválida")
      : message

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        `${req.method} ${req.url} -> ${status}: ${
          exception instanceof Error ? exception.message : String(exception)
        }`,
        exception instanceof Error ? exception.stack : undefined,
      )
    }

    res.status(status).json({
      statusCode: status,
      error,
      message,
      detail,
    })
  }
}
