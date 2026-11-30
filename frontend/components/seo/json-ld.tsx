import {
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  absoluteUrl,
} from "./site"

type JsonLdData = Record<string, unknown>

/**
 * Injeta dados estruturados (schema.org) sem executar JavaScript. O JSON é
 * serializado com `<` escapado para não permitir injeção de tags no HTML.
 */
export function JsonLd({ data }: { data: JsonLdData | JsonLdData[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  )
}

export const organizationJsonLd: JsonLdData = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: SITE_NAME,
  url: SITE_URL,
  logo: absoluteUrl("/icon.svg"),
  description: SITE_DESCRIPTION,
}

export const webSiteJsonLd: JsonLdData = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: SITE_NAME,
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  inLanguage: "pt-BR",
  publisher: { "@id": `${SITE_URL}/#organization` },
}

export function faqJsonLd(
  perguntas: { pergunta: string; resposta: string }[],
): JsonLdData {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: perguntas.map((item) => ({
      "@type": "Question",
      name: item.pergunta,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.resposta,
      },
    })),
  }
}

export const softwareApplicationJsonLd: JsonLdData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "@id": `${SITE_URL}/#software`,
  name: `${SITE_NAME} IA`,
  applicationCategory: "BusinessApplication",
  applicationSubCategory: "Plataforma de agentes de IA",
  operatingSystem: "Web",
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  inLanguage: "pt-BR",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "BRL",
    url: absoluteUrl("/pricing"),
    description: "Plano gratuito para começar com agentes de IA.",
  },
  publisher: { "@id": `${SITE_URL}/#organization` },
}
