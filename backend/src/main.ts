import { Logger } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { NestFactory } from "@nestjs/core"

import { AppModule } from "./app.module"
import { configureApp } from "./app.setup"

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { rawBody: true })
  configureApp(app)

  const config = app.get(ConfigService)
  const port = config.get<number>("port") ?? 3333

  await app.listen(port, "0.0.0.0")
  new Logger("Bootstrap").log(`API disponível em http://localhost:${port}/v1`)
}

void bootstrap()
