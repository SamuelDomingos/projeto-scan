# AGENTS.md — Project Scan

Instruções para agentes que trabalharem neste repositório.

## Memória do projeto

O contexto durável fica no Obsidian (`E:/obsidian/Memoria/Project Scan/`),
configurado em `.opencode/obsidian-memory.json`. Leia no início da sessão e
atualize ao final: `Contexto ativo.md`, `Progresso e roadmap.md` e uma nota de
sessão em `Sessões/`.

## Arquitetura

- `backend/` — NestJS 11 + Prisma 6 + PostgreSQL + BullMQ/Redis. Prefixo `v1`
  em todas as rotas (`/v1/...`). Auth por cookies httpOnly, guard global JWT,
  CSRF opcional por env.
- `frontend/` — Next.js 16 App Router. Camada de API em `lib/api` (tipos +
  rotas + `apiFetch`). Proxy same-origin em `app/api/[...path]`. Sessão roteada
  em `proxy.ts` usando `PRIVATE_ROUTES` de `components/seo/site.ts`. Domínios
  têm página de memória (`/dominios/[id]`: scans + severidades) e Meus Scans
  filtra por domínio.
- `scanner/` — worker BullMQ em container Kali. Consome a fila `scans`
  (payload `{ scanId, userId, target }`), executa OSINT (crt.sh/security.txt/
  S3/GitHub) → recon (subfinder/dnsx/naabu/nmap) → fingerprint (httpx/whatweb)
  → login (+ segunda conta/IDOR) → crawl (katana, headless para SPA) →
  formulários (GET/POST/upload) → discovery (ffuf) → nuclei (passadas por
  diretório de template) → checks web → DAST (sqlmap/dalfox/html-injection/
  commix) → acesso (CSRF/IDOR/upload/XSS DOM via Chromium) → correlação. O
  executor está em `scanner/src/pipeline.ts` (orquestração) e nos pacotes
  `scanner/src/pipeline/` (contexto, util, recon, fingerprint, crawl,
  discovery, nuclei, dast, correlacao), `scanner/src/login/` (formulario,
  agente, deterministico, etapa), `scanner/src/ai/` (planejador, triagem,
  hipoteses, cadeias, lacunas, reproducao, memoria) e `scanner/src/acesso/` (csrf,
  idor, upload, xss, supabase). `ai-steps.ts` e `login.ts` são barris de reexport. Nenhuma
  ferramenta fora da allowlist do `runner.ts` roda.
- `docker-compose.yml` — postgres, valkey, backend, frontend, scanner.

## Identidade visual

- Tema vermelho: `--primary` e `--ring` em `frontend/app/globals.css`. Não
  reintroduza azul.
- Severidade usa variáveis `--severity-*` (independentes da marca).
- Componentes de sinal: `components/scan/status-pill.tsx`,
  `step-timeline.tsx`, `event-feed.tsx`, `severity-badge.tsx`,
  `scan-progress.tsx`. Todo status deve vir acompanhado de contexto (domínio,
  alvo, hora UTC), nunca isolado.

## Segurança (regra dura)

- Scan só com autorização escrita: `Scan.authorizationConfirmed` e
  `Domain.authorizationConfirmed` são obrigatórios.
- `SCAN_MODE=lab` (default) só permite `SCAN_LAB_ALLOWLIST`; `real` bloqueia
  IP privado salvo `SCAN_ALLOW_PRIVATE=true`.
- DAST (sqlmap/dalfox/commix) exige `intensity=aggressive` **e**
  `authorizationExploit=true` **e** `authorizationConfirmed=true`. Não afrouxe
  essa regra.
- `intensity=light` é o modo rápido: recon + OSINT + fingerprint + checks web,
  sem crawl/nuclei/DAST. Use nos alvos de laboratório (`--profile lab` no
  compose).
- Toda ferramenta roda via `scanner/src/runner.ts` (allowlist fixa, sem shell,
  rate limit baixo, timeout). Nunca adicionar execução arbitrária.
- Nunca adicionar ferramenta destrutiva/DoS ao pipeline. Timeout sempre.
- Nada de credencial real no repositório; `.env` é ignorado.

## Comandos de verificação

```bash
cd backend  && npm run typecheck && npm test
cd frontend && npm run typecheck && NEXT_PUBLIC_SITE_URL=http://localhost:3000 npm run build
cd scanner  && npm run typecheck
```

## Análise por IA

- `POST /v1/scans/:id/analysis` (dono do scan, scan concluído) chama um
  endpoint compatível com OpenAI (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`) e
  grava `Scan.aiSummary/aiModel/aiGeneratedAt` + `Finding.aiPrompt`.
- O prompt recebe achados, grafo de ativos (amostra), cobertura
  (testado/limpo/pulado + motivo) e cadeias já detectadas; o resumo precisa
  apontar lacunas de cobertura.
- Sem `AI_BASE_URL` a rota responde 503; a UI mostra isso ao usuário.
- A IA **não** substitui ferramenta real: ela resume e prioriza o que
  subfinder/httpx/nmap/nuclei encontraram. Não invente achados no prompt.

## Convenções

- Código e comentários em português, nomes de domínio do produto consistentes
  (`Scan`, `Domain`, `Finding`, `ScanEvent`).
- Migrações: `prisma db push` em desenvolvimento; `prisma migrate` quando o
  projeto tiver histórico de produção.
- Sem e-mail e sem OAuth: recuperação de senha imprime o link no console.
