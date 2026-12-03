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
 && go install github.com/hahwul/dalfox/v2@latest \
 && go install github.com/lc/gau/v2/cmd/gau@latest \
 && go install github.com/trufflesecurity/trufflehog/v3@latest \
 && go install github.com/google/osv-scanner/v2/cmd/osv-scanner@latest \
 && go install github.com/projectdiscovery/interactsh/cmd/interactsh-client@latest \
 && go install github.com/sa7mon/s3scanner@latest

# retire.js: o runtime Kali não tem npm; instalamos aqui e copiamos a pasta.
FROM node:22-alpine AS npmtools
RUN npm install --prefix /opt/npmtools --omit=dev retire \
 && npm cache clean --force

# commix não vem no apt sem arrastar metasploit: instala direto do repositório.
FROM kalilinux/kali-rolling AS commixbuild
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && git clone --depth 1 https://github.com/commixproject/commix /commix \
 && git clone --depth 1 https://github.com/ticarpi/jwt_tool /jwt_tool \
 && git clone --depth 1 https://github.com/initstring/cloud_enum /cloud_enum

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
      testssl.sh \
      wafw00f \
      dnsrecon \
      gitleaks \
      feroxbuster \
      nikto \
      wpscan \
      dnstwist \
      zaproxy \
      default-jre-headless \
      python3-venv \
      python3-pip \
 && apt-get clean \
 && rm -rf /var/lib/apt/lists/*

COPY --from=gobuild /out/katana /usr/local/bin/katana
COPY --from=gobuild /out/dalfox /usr/local/bin/dalfox
COPY --from=gobuild /out/gau /usr/local/bin/gau
COPY --from=gobuild /out/trufflehog /usr/local/bin/trufflehog
COPY --from=gobuild /out/osv-scanner /usr/local/bin/osv-scanner
COPY --from=gobuild /out/interactsh-client /usr/local/bin/interactsh-client
COPY --from=gobuild /out/s3scanner /usr/local/bin/s3scanner
COPY --from=npmtools /opt/npmtools /opt/npmtools
COPY --from=commixbuild /commix /opt/commix
COPY --from=commixbuild /jwt_tool /opt/jwt_tool
COPY --from=commixbuild /cloud_enum /opt/cloud_enum
# Ferramentas Python num venv único (Kali bloqueia pip global por PEP 668).
RUN python3 -m venv /opt/pytools \
 && /opt/pytools/bin/pip install --no-cache-dir semgrep arjun graphql-cop clairvoyance \
      termcolor cprint pycryptodomex requests dnspython \
 && printf '#!/bin/sh\nexec node /opt/npmtools/node_modules/retire/lib/cli.js "$@"\n' > /usr/local/bin/retire \
 && printf '#!/bin/sh\nexec /opt/pytools/bin/python /opt/jwt_tool/jwt_tool.py "$@"\n' > /usr/local/bin/jwt_tool \
 && printf '#!/bin/sh\nexec /opt/pytools/bin/python /opt/cloud_enum/cloud_enum.py "$@"\n' > /usr/local/bin/cloud_enum \
 && chmod +x /usr/local/bin/retire /usr/local/bin/jwt_tool /usr/local/bin/cloud_enum
ENV PATH="/opt/pytools/bin:${PATH}"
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
ENV TESTSSL_BIN=testssl
ENV WAFW00F_BIN=wafw00f
ENV DNSRECON_BIN=dnsrecon
ENV GAU_BIN=gau
ENV RETIRE_BIN=retire
ENV TRUFFLEHOG_BIN=trufflehog
ENV GITLEAKS_BIN=gitleaks
ENV SEMGREP_BIN=semgrep
ENV OSV_SCANNER_BIN=osv-scanner
ENV INTERACTSH_CLIENT_BIN=interactsh-client
ENV S3SCANNER_BIN=s3scanner
ENV FEROXBUSTER_BIN=feroxbuster
ENV NIKTO_BIN=nikto
ENV WPSCAN_BIN=wpscan
ENV DNSTWIST_BIN=dnstwist
ENV ZAPROXY_BIN=zaproxy
ENV ARJUN_BIN=arjun
ENV GRAPHQL_COP_BIN=graphql-cop
ENV CLAIRVOYANCE_BIN=clairvoyance
ENV JWT_TOOL_BIN=jwt_tool
ENV CLOUD_ENUM_BIN=cloud_enum

# Sem ENTRYPOINT de shell: o Node precisa ser o PID principal.
CMD ["node", "dist/index.js"]
