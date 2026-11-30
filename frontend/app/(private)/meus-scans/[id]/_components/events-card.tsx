"use client"

import type { ScanDetail } from "@/lib/api"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { EventFeed } from "@/components/scan/event-feed"

export function EventsCard({ scan }: { scan: ScanDetail }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Eventos</CardTitle>
        <CardDescription>
          Hora (UTC), passo e mensagem — o que aconteceu, na ordem.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <EventFeed events={scan.events} aoVivo={scan.status === "RUNNING"} />
      </CardContent>
    </Card>
  )
}
