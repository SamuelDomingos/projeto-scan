import { Logger, ValidationPipe, type INestApplication } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger"
import { apiReference } from "@scalar/nestjs-api-reference"
import cookieParser from "cookie-parser"
import type { NextFunction, Request, Response } from "express"
import helmet from "helmet"

/**
 * Configuração comum da aplicação HTTP (usada pelo bootstrap e pelos testes).
 * Em desenvolvimento expõe a documentação via **Scalar** em `/docs`, servindo
 * o OpenAPI em `/openapi.json`.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService)
  const producao = config.get<string>("nodeEnv") === "production"

  app.setGlobalPrefix("v1")
  app.use(cookieParser())
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      frameguard: { action: "deny" },
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
      dnsPrefetchControl: { allow: false },
      strictTransportSecurity: producao
        ? { maxAge: 63_072_000, includeSubDomains: true, preload: true }
        : false,
      // A página do Scalar carrega o bundle de um CDN — CSP só em produção.
      contentSecurityPolicy: producao ? undefined : false,
    }),
  )
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.setHeader("X-Frame-Options", "DENY")
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin")
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
    )
    res.setHeader("X-DNS-Prefetch-Control", "off")
    if (producao) {
      res.setHeader(
        "Strict-Transport-Security",
        "max-age=63072000; includeSubDomains; preload",
      )
    }
    next()
  })

  const http = app.getHttpAdapter().getInstance() as {
    set: (chave: string, valor: unknown) => void
    get: (caminho: string, handler: (req: Request, res: Response) => void) => void
  }

  const trustProxy = (process.env.TRUST_PROXY ?? "").trim().toLowerCase()
  if (trustProxy && trustProxy !== "0" && trustProxy !== "false") {
    const valor =
      trustProxy === "true"
        ? 1
        : /^\d+$/.test(trustProxy)
          ? Number(trustProxy)
          : trustProxy
    http.set("trust proxy", valor)
  }

  const origins = config.get<string[]>("corsOrigins") ?? []
  app.enableCors({
    origin: origins.length > 0 ? origins : false,
    credentials: true,
    methods: "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS",
    allowedHeaders: ["Content-Type", "Authorization", "x-csrf-token"],
  })

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )

  app.enableShutdownHooks()

  if (!producao) {
    const documento = new DocumentBuilder()
      .setTitle("Project Scan API")
      .setDescription("API da plataforma Project Scan (varredura de segurança)")
      .setVersion("1.0")
      .addBearerAuth()
      .addCookieAuth("access_token")
      .build()

    const openapi = SwaggerModule.createDocument(app, documento)

    http.get("/openapi.json", (_req, res) => {
      res.json(openapi)
    })

    const scalar = apiReference({
      url: "/openapi.json",
      pageTitle: "Project Scan API",
    }) as unknown as (req: Request, res: Response, next: NextFunction) => void

    app.use("/docs", scalar)

    new Logger("Docs").log("Documentação Scalar em /docs (OpenAPI em /openapi.json)")
  }
}
