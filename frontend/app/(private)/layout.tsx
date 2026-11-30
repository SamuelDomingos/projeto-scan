import { cookies } from "next/headers"
import type { Metadata } from "next"

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { TooltipProvider } from "@/components/ui/tooltip"
import { AppHeader } from "./_components/app-header"
import { AppSidebar } from "./_components/app-sidebar"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: {
    absolute: "Project Scan",
  },
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
  alternates: {
    canonical: null,
  },
}

const layout = async ({ children }: { children: React.ReactNode }) => {
  const cookieStore = await cookies()
  const defaultOpen = cookieStore.get("sidebar_state")?.value !== "false"

  return (
    <TooltipProvider delayDuration={0}>
      <SidebarProvider defaultOpen={defaultOpen}>
        <AppSidebar />

        <SidebarInset className="min-w-0">
          <AppHeader />

          <main className="flex min-w-0 flex-1 flex-col gap-6 overflow-x-clip p-4 md:p-6">
            {children}
          </main>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}

export default layout
