import * as React from "react"

const MOBILE_BREAKPOINT = 768

const consultaMovel = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

function subscrever(aoMudar: () => void) {
  const mql = window.matchMedia(consultaMovel)
  mql.addEventListener("change", aoMudar)
  return () => mql.removeEventListener("change", aoMudar)
}

function lerTela() {
  return window.innerWidth < MOBILE_BREAKPOINT
}

function lerTelaNoServidor() {
  return false
}

export function useIsMobile() {
  return React.useSyncExternalStore(
    subscrever,
    lerTela,
    lerTelaNoServidor
  )
}
