# Project Scan

Plataforma de varredura de segurança com ferramentas reais do Kali Linux.
Monorepo: API NestJS + interface Next.js + worker de scan em container Kali,
orquestrados por Docker Compose e fila BullMQ.

## Páginas

| Rota            | O que faz                                                       |
| --------------- | --------------------------------------------------------------- |
| `/novo-scan`    | Escolhe domínio autorizado, perfil e confirma autorização        |
| `/meus-scans`   | Histórico com status, progresso e severidades                    |
| `/meus-scans/[id]` | Pipeline ao vivo (SSE), eventos com hora UTC e achados        |
| `/dominios`     | Cadastro de alvos e controle de autorização escrita              |
| `/metricas`     | Volume por dia (30d), severidades e status                       |
| `/minha-conta`  | Perfil, troca de senha e sessão                                  |
| `/auth`         | Login, cadastro e recuperação de senha (link no console)          |

## Stack

- **backend/** — NestJS 11, Prisma 6, PostgreSQL, BullMQ, SSE via Redis pub/sub.
- **frontend/** — Next.js 16 (App Router), Tailwind 4 + shadcn/21st, TanStack Query.
- **scanner/** — worker Node em `kalilinux/kali-rolling` com `subfinder`, `httpx`,
  `nmap` e `nuclei`.
- **docker-compose.yml** — postgres, valkey, backend, frontend, scanner.

## Como rodar

### Docker (recomendado)

```bash
docker compose up --build
```

- Interface: http://localhost:3000
- API: http://localhost:3333/v1 (Swagger em `/docs`)
- Usuário de seed: `admin@scan.local` / `scan1234`

O backend roda `prisma db push` no start. Para popular o seed:

```bash
docker compose exec backend npm run prisma:seed
```

### Local (sem Docker)

1. Suba Postgres e Valkey (`docker compose up -d postgres valkey`).
2. Backend:
   ```bash
   cd backend
   cp .env.example .env        # ajuste JWT_ACCESS_SECRET e SECRETS_ENCRYPTION_KEY
   npm install
   npx prisma db push
   npm run prisma:seed
   npm run start:dev
   ```
3. Frontend:
   ```bash
   cd frontend
   cp .env.example .env.local
   npm install
   npm run dev
   ```
4. Scanner (requer subfinder/httpx/nmap/nuclei no PATH; no Windows use o container):
   ```bash
   cd scanner
   cp .env.example .env
   npm install
   npm run dev
   ```

## Motor de scan

Pipeline executado pelo worker, em ordem, conforme perfil **e intensidade**:

| Etapa | Ferramentas | O que produz |
|---|---|---|
| OSINT | crt.sh, security.txt, S3, GitHub | subdomínios históricos, arquivos de política, buckets e repositórios citando o domínio |
| Recon | subfinder, dnsx, naabu, nmap | subdomínios, IPs, portas e serviços |
| Fingerprint | httpx `-tech-detect`, whatweb | tecnologias do alvo |
| Crawl | katana | URLs, endpoints e parâmetros |
| Discovery | ffuf (wordlist fixa, rate baixo) | caminhos expostos (`.git`, `.env`, dumps, manifests) |
| Detecção | nuclei (CVE/exposure/misconfig/takeover) | falhas conhecidas |
| Checks web | fetch nativo | headers, CORS, cookies, TRACE, source maps, GraphQL, directory listing |
| DAST | sqlmap, dalfox, htmli, commix | exploração confirmada (só `aggressive`) |
| Correlação | regras determinísticas | cadeias entre achados (`finding_links`) |

| Intensidade | O que roda |
|---|---|
| `light` | recon + OSINT + fingerprint + checks web (modo rápido, sem crawl/nuclei/DAST) |
| `standard` | + crawl + discovery + nuclei |
| `aggressive` | + DAST (exige `authorizationExploit=true` e autorização escrita) |

### Laboratório local (alvos de treino)

```bash
docker compose --profile lab up -d juice-shop dvwa webgoat
```

| Alvo | URL |
|---|---|
| OWASP Juice Shop | http://localhost:3100 · `juice-shop.local` |
| DVWA | http://localhost:3101 · `dvwa.local` |
| WebGoat | http://localhost:3102 · `webgoat.local` |

Use `intensity: light` para iterar rápido nos checks e `aggressive` para
exercitar o DAST nesses alvos (feitos para serem atacados).

Cada execução de ferramenta grava `test_runs` (comando, args, saída, duração) e
cada achado confirmado grava `evidence` (conteúdo + sha256). O grafo do scan
fica em `assets` (domínio → subdomínio/IP → porta → URL/endpoint/parâmetro →
tecnologia), com `hypotheses` e `coverage` (o que foi testado, limpo ou pulado).

Cada etapa também grava um `ScanEvent` (tipo, passo, mensagem, hora UTC) e
publica no canal `scan:<id>:events`; a tela assina por SSE e atualiza em tempo
real.

### Relatório

- `GET /v1/scans/:id/report?format=html|pdf&brand=<marca>` — relatório
  executivo com score, severidades, achados com evidência, cobertura e cadeias.
  O PDF usa a marca informada (white-label básico).
- `POST /v1/scans/:id/leaks` — vazamentos de credenciais do domínio via HIBP
  (`HIBP_API_KEY`; sem chave responde 503).

### Análise por IA

Depois do scan concluído, o botão **Gerar análise** chama
`POST /v1/scans/:id/analysis`:

- resumo executivo + ordem de correção (`Scan.aiSummary`);
- um prompt de correção por achado (`Finding.aiPrompt`), copiável na tela.

Funciona com qualquer endpoint compatível com OpenAI (OpenAI, OpenRouter,
Ollama, LM Studio). Configure `AI_BASE_URL`, `AI_API_KEY` (quando necessário) e
`AI_MODEL` no backend. Sem `AI_BASE_URL`, o recurso fica desligado com erro
explícito — os achados das ferramentas reais continuam funcionando normalmente.

### Guardas de escopo (obrigatórias)

- A criação do scan exige `authorizationConfirmed = true` e domínio autorizado.
- Worker revalida o alvo antes de rodar:
  - `SCAN_MODE=lab` (default): host precisa estar em `SCAN_LAB_ALLOWLIST`.
  - `SCAN_MODE=real`: aceita alvos públicos, mas bloqueia IP privado/loopback,
    salvo `SCAN_ALLOW_PRIVATE=true`.
- Timeout por ferramenta (`SCAN_TOOL_TIMEOUT_MS`) com kill do grupo de processos.
- Cancelamento: o backend marca `CANCELLED`; o worker checa entre etapas.

> Nenhum scan deve rodar em alvo sem autorização escrita. O modo `real` não
> substitui essa autorização — ele só libera a resolução DNS pública.

## Banco e auditoria

Schema em `backend/prisma/schema.prisma`: `User`, `RefreshToken`,
`PasswordResetToken`, `AuditLog`, `Domain`, `Scan`, `ScanEvent`, `Finding`.

Autenticação: e-mail + senha (Argon2), cookies httpOnly, refresh rotativo com
detecção de reuso. Sem OAuth e sem envio de e-mail: o link de recuperação é
impresso no console do backend (foco local).

## Scripts úteis

| Onde     | Comando                 | Efeito                     |
| -------- | ----------------------- | -------------------------- |
| backend  | `npm run typecheck`     | TypeScript sem emitir      |
| backend  | `npm test`              | Jest                       |
| frontend | `npm run typecheck`     | TypeScript sem emitir      |
| frontend | `npm run build`         | Build de produção          |
| scanner  | `npm run typecheck`     | TypeScript sem emitir      |
