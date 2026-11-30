import * as Joi from "joi"

/**
 * Validação das variáveis de ambiente. O processo falha no boot se algo
 * obrigatório estiver ausente ou malformado.
 */
export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid("development", "production", "test")
    .default("development"),
  PORT: Joi.number().port().default(3333),

  DATABASE_URL: Joi.string()
    .uri({ scheme: ["postgresql", "postgres"] })
    .required(),
  REDIS_URL: Joi.string()
    .uri({ scheme: ["redis", "rediss"] })
    .required(),

  FRONTEND_URL: Joi.string().uri().required(),
  CORS_ORIGINS: Joi.string().default("http://localhost:3000"),

  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  ACCESS_TOKEN_TTL: Joi.string().default("15m"),
  REFRESH_TOKEN_TTL_DAYS: Joi.number().min(1).max(365).default(30),
  COOKIE_DOMAIN: Joi.string().allow("").default(""),
  COOKIE_SECURE: Joi.boolean().truthy("true").falsy("false").default(true),
  CSRF_ENABLED: Joi.boolean().truthy("true").falsy("false").default(false),

  SECRETS_ENCRYPTION_KEY: Joi.string().min(32).required(),

  AI_BASE_URL: Joi.string().allow("").uri().default(""),
  AI_API_KEY: Joi.string().allow("").default(""),
  AI_MODEL: Joi.string().default("gpt-4o-mini"),
  AI_TIMEOUT_MS: Joi.number().min(1000).default(60000),

  HIBP_API_KEY: Joi.string().allow("").default(""),

  AUTH_THROTTLE_TTL: Joi.number().default(60),
  AUTH_THROTTLE_LIMIT: Joi.number().default(10),

  SCAN_MODE: Joi.string().valid("lab", "real").default("lab"),
  SCAN_ALLOW_PRIVATE: Joi.boolean()
    .truthy("true")
    .falsy("false")
    .default(false),
  SCAN_LAB_ALLOWLIST: Joi.string().allow("").default(""),
  SCAN_MAX_CONCURRENT: Joi.number().min(1).max(20).default(2),
  SCAN_TOOL_TIMEOUT_MS: Joi.number().min(1000).default(300000),
  SCAN_PROXIES: Joi.string().allow("").default(""),
})
