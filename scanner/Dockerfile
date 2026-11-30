# syntax=docker/dockerfile:1
# Worker de varredura: Node build separado + Kali somente com o runtime.
# O toolchain Go (~250MB) e o cache do npm nunca chegam à imagem final.

FROM node:22-alpine AS nodebuild
WORKDIR /app
COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build \
 && npm prune --omit=dev \
 && npm cache clean --force

# katana e dalfox não têm pacote confiável no apt: compilamos estático aqui.
FROM golang:1.26-alpine AS gobuild
ENV CGO_ENABLED=0
ENV GOBIN=/out
RUN mkdir -p /out \
 && go install github.com/projectdiscovery/katana/cmd/katana@v1.8.0 \
 && go install github.com/hahwul/dalfox/v2@latest

# commix não vem no apt sem arrastar metasploit: instala direto do repositório.
FROM kalilinux/kali-rolling AS commixbuild
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && git clone --depth 1 https://github.com/commixproject/commix /commix

FROM kalilinux/kali-rolling

ENV DEBIAN_FRONTEND=noninteractive
ENV NODE_ENV=production
ENV GOBIN=/usr/local/bin
ENV PATH="/usr/local/bin:${PATH}"

# Runtime mínimo: Node + ferramentas usadas pelo pipeline. Sem npm, sem Go.
# `commix` fica de fora de propósito: no Kali ele depende de
# metasploit-framework (+postgres/ruby), que adiciona vários GB. O worker
# detecta a ausência e registra a etapa como "skipped" na cobertura.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      ca-certificates \
      nodejs \
      nmap \
      subfinder \
      dnsx \
      naabu \
      nuclei \
      httpx-toolkit \
      whatweb \
      ffuf \
      sqlmap \
      python3 \
      chromium \
 && apt-get clean \
 && rm -rf /var/lib/apt/lists/*

COPY --from=gobuild /out/katana /usr/local/bin/katana
COPY --from=gobuild /out/dalfox /usr/local/bin/dalfox
COPY --from=commixbuild /commix /opt/commix
# Templates do nuclei embutidos: sem isso o worker depende do download em
# runtime e qualquer passada com `-duc` (sem update check) fica sem template.
RUN nuclei -update-templates \
 && test -d /root/.local/nuclei-templates
# Kali novo só tem `python3`; o shebang do commix procura `python`.
# Wrapper explícito evita "env: 'python': No such file or directory".
RUN printf '#!/bin/sh\nexec python3 /opt/commix/commix.py "$@"\n' > /usr/local/bin/commix \
 && chmod +x /usr/local/bin/commix /opt/commix/commix.py

WORKDIR /app
COPY --from=nodebuild /app/node_modules ./node_modules
COPY --from=nodebuild /app/dist ./dist
COPY package.json ./

ENV SUBFINDER_BIN=subfinder
ENV DNSX_BIN=dnsx
ENV NAABU_BIN=naabu
ENV HTTPX_BIN=httpx-toolkit
ENV NMAP_BIN=nmap
ENV WHATWEB_BIN=whatweb
ENV KATANA_BIN=katana
ENV FFUF_BIN=ffuf
ENV NUCLEI_BIN=nuclei
ENV SQLMAP_BIN=sqlmap
ENV DALFOX_BIN=dalfox
ENV COMMIX_BIN=commix

# Sem ENTRYPOINT de shell: o Node precisa ser o PID principal.
CMD ["node", "dist/index.js"]
