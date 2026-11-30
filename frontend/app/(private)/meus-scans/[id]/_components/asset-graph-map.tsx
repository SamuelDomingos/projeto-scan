"use client"

import { useCallback, useMemo, useRef, useState, useEffect } from "react"
import ForceGraph2D, {
  type ForceGraphMethods,
  type NodeObject,
} from "react-force-graph-2d"

import type {
  AssetType,
  FindingSeverity,
  ScanAsset,
  ScanFinding,
} from "@/lib/api"
import { cn } from "@/lib/utils"
import { Skeleton } from "@/components/ui/skeleton"

const CORES: Record<AssetType, string> = {
  DOMAIN: "#dc2626",
  SUBDOMAIN: "#f97316",
  IP: "#f59e0b",
  PORT: "#3b82f6",
  URL: "#06b6d4",
  ENDPOINT: "#60a5fa",
  PARAMETER: "#a855f7",
  TECHNOLOGY: "#22c55e",
  SECRET: "#991b1b",
}

const CORES_SEVERIDADE: Record<FindingSeverity, string> = {
  CRITICAL: "#b91c1c",
  HIGH: "#dc2626",
  MEDIUM: "#f59e0b",
  LOW: "#3b82f6",
  INFO: "#64748b",
}

type TipoNo = AssetType | "FINDING"

type NoGrafo = {
  id: string
  label: string
  tipo: TipoNo
  valor: string
  cor: string
  kind: "asset" | "finding"
}

/** Raio em unidades do grafo. */
function raioDoNo(no: Pick<NoGrafo, "kind">): number {
  return no.kind === "finding" ? 3.5 : 5
}

type Aresta = { source: string; target: string }

const ORDEM_TIPOS: TipoNo[] = [
  "DOMAIN",
  "SUBDOMAIN",
  "IP",
  "PORT",
  "URL",
  "ENDPOINT",
  "PARAMETER",
  "TECHNOLOGY",
  "SECRET",
  "FINDING",
]

function escapar(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function normalizarHost(valor: string): string {
  return valor
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .split("/")[0]
    .replace(/:\d+$/, "")
    .replace(/\.$/, "")
}

function hostDeUrl(valor: string): string | null {
  const bruto = valor.trim().toLowerCase()
  try {
    return normalizarHost(
      new URL(bruto.includes("://") ? bruto : `http://${bruto}`).host
    )
  } catch {
    return null
  }
}

/** Host do ativo: metadata primeiro; senão deduz do valor. */
function hostDoAtivo(ativo: ScanAsset): string | null {
  const meta = ativo.metadata ?? {}

  for (const chave of ["host", "hostname", "ip", "target", "domain"]) {
    const valor = meta[chave]
    if (typeof valor === "string" && valor.trim())
      return normalizarHost(valor)
  }

  if (ativo.type === "URL" || ativo.type === "ENDPOINT")
    return hostDeUrl(ativo.value)

  if (ativo.type === "PORT") {
    const semEsquema = ativo.value.replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    const indice = semEsquema.lastIndexOf(":")
    if (indice > 0) return normalizarHost(semEsquema.slice(0, indice))
  }

  return null
}

function truncar(valor: string, limite: number): string {
  return valor.length > limite ? `${valor.slice(0, limite)}⬦` : valor
}

/** Monta nós e arestas a partir dos ativos e achados. */
function montarGrafo(assets: ScanAsset[], findings: ScanFinding[]) {
  const nos = new Map<string, NoGrafo>()
  const arestas: Aresta[] = []
  const chavesAresta = new Set<string>()

  const assetIdParaNo = new Map<string, string>()
  const ativoPorNo = new Map<string, ScanAsset>()
  const primeiroPorValor = new Map<string, string>()
  const porTipoEValor = new Map<string, string>()
  const dominios: string[] = []
  const dominiosPorValor: Array<{ valor: string; id: string }> = []
  const urlOuEndpoint: Array<[string, ScanAsset]> = []

  function ligar(origem: string, destino: string) {
    if (origem === destino) return
    const chave = `${origem}->${destino}`
    if (chavesAresta.has(chave)) return
    chavesAresta.add(chave)
    arestas.push({ source: origem, target: destino })
  }

  for (const ativo of assets) {
    const id = `${ativo.type}:${ativo.value}`
    if (nos.has(id)) continue

    nos.set(id, {
      id,
      label: truncar(ativo.value, 22),
      tipo: ativo.type,
      valor: ativo.value,
      cor: CORES[ativo.type] ?? "#737373",
      kind: "asset",
    })

    assetIdParaNo.set(ativo.id, id)
    ativoPorNo.set(id, ativo)

    const valorNormalizado = normalizarHost(ativo.value)
    if (!primeiroPorValor.has(valorNormalizado))
      primeiroPorValor.set(valorNormalizado, id)
    porTipoEValor.set(`${ativo.type}:${valorNormalizado}`, id)

    if (ativo.type === "DOMAIN") {
      dominios.push(id)
      dominiosPorValor.push({ valor: valorNormalizado, id })
    }
    if (ativo.type === "URL" || ativo.type === "ENDPOINT")
      urlOuEndpoint.push([id, ativo])
  }

  // Domínio mais específico primeiro: 575 subdomínios � 12 mil ativos virou
  // O(n²) e travava a aba.
  dominiosPorValor.sort((a, b) => b.valor.length - a.valor.length)

  /** Procura o ativo dominante de um host, opcionalmente restrito por tipo. */
  function noDoHost(host: string, tipos: AssetType[]): string | null {
    for (const tipo of tipos) {
      const encontrado = porTipoEValor.get(`${tipo}:${host}`)
      if (encontrado) return encontrado
    }
    return null
  }

  for (const ativo of assets) {
    const id = assetIdParaNo.get(ativo.id)
    if (!id) continue

    if (ativo.parentId) {
      const pai = assetIdParaNo.get(ativo.parentId)
      if (pai) {
        ligar(pai, id)
        continue
      }
    }

    const host = hostDoAtivo(ativo)

    switch (ativo.type) {
      case "SUBDOMAIN": {
        const valor = normalizarHost(ativo.value)
        const pai = dominiosPorValor.find((dominio) =>
          valor.endsWith(`.${dominio.valor}`)
        )
        if (pai) ligar(pai.id, id)
        break
      }

      case "PORT": {
        if (!host) break
        const pai = noDoHost(host, ["SUBDOMAIN", "DOMAIN", "IP"])
        if (pai) ligar(pai, id)
        break
      }

      case "URL": {
        if (!host) break
        const pai = noDoHost(host, ["SUBDOMAIN", "DOMAIN", "IP"])
        if (pai) ligar(pai, id)
        break
      }

      case "ENDPOINT": {
        if (!host) break
        const pai = noDoHost(host, ["URL", "SUBDOMAIN", "DOMAIN", "IP"])
        if (pai) ligar(pai, id)
        break
      }

      case "PARAMETER": {
        const pai = noDoHost(host ?? "", ["URL", "ENDPOINT"])
        if (pai) {
          ligar(pai, id)
          break
        }
        // Sem host, tenta o primeiro URL cujo valor contém o parâmetro.
        const contem = urlOuEndpoint.find(([, outro]) =>
          outro.value.includes(ativo.value)
        )
        if (contem) ligar(contem[0], id)
        break
      }

      case "TECHNOLOGY": {
        const pai = noDoHost(host ?? "", ["URL", "ENDPOINT"])
        if (pai) ligar(pai, id)
        break
      }

      default:
        break
    }
  }

  const dominioPadrao = dominios[0] ?? null

  for (const achado of findings) {
    const id = `FINDING:${achado.id}`
    const severidade = CORES_SEVERIDADE[achado.severity] ?? "#737373"

    nos.set(id, {
      id,
      label: truncar(achado.title, 30),
      tipo: "FINDING",
      valor: achado.title,
      cor: severidade,
      kind: "finding",
    })

    let alvo: string | null = null

    if (achado.asset) {
      const referencia = achado.asset
      const alvoNormalizado = normalizarHost(referencia)
      alvo =
        primeiroPorValor.get(alvoNormalizado) ??
        [...nos.values()].find(
          (no) =>
            no.kind === "asset" &&
            (normalizarHost(no.valor) === alvoNormalizado ||
              no.valor.toLowerCase().includes(referencia.toLowerCase()))
        )?.id ??
        null
    }

    const destino = alvo ?? dominioPadrao
    if (destino) ligar(destino, id)
  }

  return { nodes: [...nos.values()], links: arestas }
}

/** Mapa de força estilo Obsidian: ativos + achados, com zoom, pan e nós arrastáveis. */
export function AssetGraphMap({
  assets,
  findings,
  className,
  preencher = false,
}: {
  assets: ScanAsset[]
  findings: ScanFinding[]
  className?: string
  /** Ocupa toda a altura do contêiner (usado na tela cheia). */
  preencher?: boolean
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const grafoRef = useRef<ForceGraphMethods | undefined>(undefined)
  const ultimos = useRef({ assets, findings })
  const jaAjustou = useRef<string | null>(null)
  const medidas = useRef<{ escala: number; larguras: Map<string, number> }>({
    escala: 0,
    larguras: new Map(),
  })
  const [tamanho, setTamanho] = useState({ largura: 0, altura: 0 })

  ultimos.current = { assets, findings }

  // Só recalcula o grafo quando muda o conjunto de nós � evita o canvas
  // "pular" a cada poll/refresh do scan.
  const assinatura = useMemo(
    () =>
      `${assets.map((ativo) => ativo.id).join("|")}#${findings
        .map((achado) => `${achado.id}:${achado.severity}`)
        .join("|")}`,
    [assets, findings]
  )

  const dados = useMemo(
    () => montarGrafo(ultimos.current.assets, ultimos.current.findings),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [assinatura]
  )

  const contagem = useMemo(() => {
    const mapa = new Map<TipoNo, number>()
    for (const no of dados.nodes)
      mapa.set(no.tipo, (mapa.get(no.tipo) ?? 0) + 1)
    return mapa
  }, [dados.nodes])

  useEffect(() => {
    const elemento = containerRef.current
    if (!elemento) return

    const medir = () => {
      const retangulo = elemento.getBoundingClientRect()
      const largura = Math.floor(retangulo.width)
      const altura = Math.floor(retangulo.height)
      if (largura > 0 && altura > 0) setTamanho({ largura, altura })
    }

    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [])

  // Forças mais curtas: nós próximos, como no Obsidian.
  useEffect(() => {
    const grafo = grafoRef.current
    if (!grafo) return

    const carga = grafo.d3Force("charge")
    const link = grafo.d3Force("link")
    const centro = grafo.d3Force("center")

    carga?.strength?.(-55)
    link?.distance?.(24)
    centro?.strength?.(0.06)
    jaAjustou.current = null
  }, [dados, tamanho.largura])

  const pintarNo = useCallback(
    (no: NodeObject, ctx: CanvasRenderingContext2D, escala: number) => {
      const dado = no as NodeObject<NoGrafo>
      const x = dado.x ?? 0
      const y = dado.y ?? 0
      const raio = raioDoNo(dado)

      ctx.beginPath()
      ctx.arc(x, y, raio, 0, Math.PI * 2)
      ctx.fillStyle = dado.cor
      ctx.fill()
      ctx.lineWidth = 1 / escala
      ctx.strokeStyle = "rgba(0, 0, 0, 0.25)"
      ctx.stroke()
    },
    []
  )

  /**
   * Rótulos com prioridade e anti-sobreposição. Desenhar texto em 13 mil nós
   * virava uma sopa ilegível: aqui cada rótulo só aparece se couber (achados
   * e estrutura primeiro; detalhe só com zoom).
   */
  const pintarRotulos = useCallback(
    (ctx: CanvasRenderingContext2D, escala: number) => {
      const grafo = grafoRef.current
      if (!grafo || escala <= 0 || tamanho.largura === 0) return

      const canto1 = grafo.screen2GraphCoords(0, 0)
      const canto2 = grafo.screen2GraphCoords(tamanho.largura, tamanho.altura)

      const prioridade = (no: NoGrafo): number => {
        if (no.kind === "finding") return 2
        if (no.tipo === "DOMAIN" || no.tipo === "SUBDOMAIN") return 1
        return 0
      }

      // Como antes: texto só aparece com zoom suficiente para caber.
      const visivel = (no: NoGrafo): boolean => {
        if (no.kind === "finding") return escala >= 0.5
        if (no.tipo === "DOMAIN" || no.tipo === "SUBDOMAIN") return escala >= 0.5
        return escala >= 0.75
      }

      const nos = dados.nodes as unknown as Array<
        NoGrafo & { x?: number; y?: number }
      >
      const candidatos = nos
        .filter(visivel)
        .sort((a, b) => prioridade(b) - prioridade(a))

      const fonte = 10 / escala
      ctx.font = `${fonte}px ui-sans-serif, system-ui, sans-serif`
      ctx.textAlign = "center"
      ctx.textBaseline = "top"

      // measureText por nó a cada frame custa caro com centenas de nós.
      if (medidas.current.escala !== escala) {
        medidas.current = { escala, larguras: new Map() }
      }
      const larguras = medidas.current.larguras

      const ocupados: Array<{ x1: number; y1: number; x2: number; y2: number }> =
        []
      const MAX_ROTULOS = 90
      let desenhados = 0

      for (const no of candidatos) {
        if (desenhados >= MAX_ROTULOS) break

        const x = no.x ?? 0
        const y = no.y ?? 0
        // Fora da tela não precisa de rótulo (e não pode ocupar espaço).
        if (
          x < canto1.x - 60 ||
          x > canto2.x + 60 ||
          y < canto1.y - 60 ||
          y > canto2.y + 60
        )
          continue

        const medida =
          larguras.get(no.label) ??
          (() => {
            const valor = ctx.measureText(no.label).width
            larguras.set(no.label, valor)
            return valor
          })()
        const topo = y + raioDoNo(no) + 3 / escala
        const caixa = {
          x1: x - medida / 2 - 2 / escala,
          y1: topo - 1 / escala,
          x2: x + medida / 2 + 2 / escala,
          y2: topo + fonte + 1 / escala,
        }

        const colide = ocupados.some(
          (outro) =>
            caixa.x1 < outro.x2 &&
            caixa.x2 > outro.x1 &&
            caixa.y1 < outro.y2 &&
            caixa.y2 > outro.y1
        )
        if (colide) continue

        ocupados.push(caixa)
        ctx.fillStyle =
          no.kind === "finding"
            ? "rgba(248, 113, 113, 0.95)"
            : "rgba(148, 163, 184, 0.85)"
        ctx.fillText(no.label, x, topo)
        desenhados += 1
      }
    },
    [dados.nodes, tamanho.largura, tamanho.altura]
  )

  const areaNo = useCallback(
    (no: NodeObject, cor: string, ctx: CanvasRenderingContext2D) => {
      const dado = no as NodeObject<NoGrafo>
      ctx.beginPath()
      ctx.arc(dado.x ?? 0, dado.y ?? 0, raioDoNo(dado) + 3, 0, Math.PI * 2)
      ctx.fillStyle = cor
      ctx.fill()
    },
    []
  )

  const rotuloNo = useCallback((no: NodeObject) => {
    const dado = no as NodeObject<NoGrafo>
    if (dado.kind === "finding") {
      return `<b>ACHADO</b>: ${escapar(dado.valor)}`
    }
    return `<b>${escapar(dado.tipo)}</b>: ${escapar(dado.valor)}`
  }, [])

  return (
    <div
      className={cn(
        "flex flex-col gap-2",
        preencher && "h-full min-h-0",
        className
      )}
    >
      <div
        ref={containerRef}
        className={cn(
          "relative w-full overflow-hidden border border-border bg-card",
          preencher ? "min-h-0 flex-1" : "h-[420px]"
        )}
      >
        {tamanho.largura === 0 ? (
          <Skeleton className="h-full w-full" />
        ) : (
          <ForceGraph2D
            ref={grafoRef}
            width={tamanho.largura}
            height={tamanho.altura}
            graphData={dados}
            backgroundColor="rgba(0,0,0,0)"
            nodeId="id"
            nodeLabel={rotuloNo}
            nodeCanvasObject={pintarNo}
            nodePointerAreaPaint={areaNo}
            linkColor={() => "rgba(115, 115, 115, 0.35)"}
            linkWidth={0.6}
            linkDirectionalArrowLength={3}
            linkDirectionalArrowRelPos={1}
            cooldownTicks={45}
            warmupTicks={dados.nodes.length > 2000 ? 8 : 20}
            d3AlphaDecay={0.05}
            d3VelocityDecay={0.45}
            enableNodeDrag
            enableZoomInteraction
            enablePanInteraction
            onNodeDragEnd={(no) => {
              // Como no Obsidian: o nó arrastado fica onde o usuário soltou.
              no.fx = no.x
              no.fy = no.y
            }}
            onRenderFramePost={pintarRotulos}
            onEngineStop={() => {
              if (jaAjustou.current === assinatura) return
              jaAjustou.current = assinatura
              grafoRef.current?.zoomToFit(350, 32)
            }}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {ORDEM_TIPOS.map((tipo) => {
          const total = contagem.get(tipo) ?? 0
          if (total === 0) return null
          const cor = tipo === "FINDING" ? "#94a3b8" : CORES[tipo]

          return (
            <span
              key={tipo}
              className="flex items-center gap-1.5 font-mono text-[0.5625rem] tracking-[0.12em] text-muted-foreground uppercase"
            >
              <span
                className="size-1.5 rounded-full"
                style={{ backgroundColor: cor }}
                aria-hidden
              />
              {tipo === "FINDING" ? "achado" : tipo.toLowerCase()} {total}
            </span>
          )
        })}

        <span className="ml-auto font-mono text-[0.5625rem] text-muted-foreground">
          {dados.nodes.length} nós · {dados.links.length} arestas
        </span>
      </div>
    </div>
  )
}
