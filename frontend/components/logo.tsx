"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

// Marca do sistema: radar com mira, desenhado com `currentColor` (classe
// `text-brand`), então a cor segue o tema (vermelho).
export function Logo({
  className,
  title = "Project Scan",
}: {
  className?: string
  title?: string
}) {
  return (
    <svg
      role="img"
      aria-label={title}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("size-6 shrink-0 text-brand", className)}
    >
      <title>{title}</title>
      <circle cx="24" cy="24" r="20" stroke="currentColor" strokeWidth="3" />
      <circle cx="24" cy="24" r="11" stroke="currentColor" strokeWidth="2" opacity="0.55" />
      <path
        d="M24 4v9M24 35v9M4 24h9M35 24h9"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d="M24 24 41 13"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="24" cy="24" r="3.5" fill="currentColor" />
    </svg>
  )
}
